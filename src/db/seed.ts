import "dotenv/config";
import {deriveMapPlacementFlags} from "../lib/booster-triggers";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db, pool } from "./index";
import { ensureFantasyBoosterSchema } from "./ensure-booster-schema";
import {
  DEFAULT_PRICING_CONFIG,
  fantasyRosterPlayers,
  fantasyRosters,
  leagueMembers,
  leagues,
  matches,
  matchPlayerStats,
  matchMapPlayerStats,
  players,
  teams,
  tournaments,
  users,
} from "./schema";
import {
  recalculateStandingsAndScores,
  recalculateTournamentPrices,
} from "../lib/tournament-service";

interface SeedPlayer {
  nickname: string;
  fullName?: string;
  country: string;
  role: "AWPer" | "IGL" | "Entry" | "Rifler" | "Support" | "Lurker";
  rating: number;
  adr: number;
  kast: number;
  kpr: number;
  dpr: number;
  impact: number;
  isTba?: boolean;
}

interface SeedTeam {
  code: string;
  name: string;
  country: string;
  groupName: "Group A" | "Group B" | "Playoffs";
  seedType: string;
  hltvRank: number | null;
  vrsRank: number | null;
  coach: string | null;
  primaryColor: string;
  secondaryColor: string;
  roster: SeedPlayer[];
}

const RIC_X_TEAMS: SeedTeam[] = [
  // HIGH SEEDS (PLAYOFFS)
  {
    code: "M80",
    name: "M80",
    country: "US",
    groupName: "Playoffs",
    seedType: "High Seed (Open Registration)",
    hltvRank: 33,
    vrsRank: 30,
    coach: "dephh",
    primaryColor: "#14b8a6",
    secondaryColor: "#e2e8f0",
    roster: [
      { nickname: "Lake", fullName: "Mason Sanderson", country: "US", role: "Entry", rating: 1.18, adr: 83.4, kast: 73.1, kpr: 0.77, dpr: 0.67, impact: 1.24 },
      { nickname: "slaxz-", fullName: "Fritz Dietrich", country: "DE", role: "AWPer", rating: 1.15, adr: 74.6, kast: 74.2, kpr: 0.73, dpr: 0.60, impact: 1.12 },
      { nickname: "Swisher", fullName: "Michael Schmid", country: "US", role: "Rifler", rating: 1.11, adr: 78.2, kast: 72.5, kpr: 0.71, dpr: 0.65, impact: 1.10 },
      { nickname: "JBa", fullName: "Jadan Postma", country: "US", role: "Lurker", rating: 1.07, adr: 71.8, kast: 73.8, kpr: 0.67, dpr: 0.63, impact: 1.01 },
      { nickname: "s1n", fullName: "Elias Stein", country: "DE", role: "IGL", rating: 0.99, adr: 67.5, kast: 71.2, kpr: 0.61, dpr: 0.66, impact: 0.93 },
    ],
  },
  {
    code: "SAW",
    name: "SAW",
    country: "PT",
    groupName: "Playoffs",
    seedType: "High Seed (Open Registration)",
    hltvRank: 46,
    vrsRank: 48,
    coach: "ner0",
    primaryColor: "#c89b3c",
    secondaryColor: "#1f2937",
    roster: [
      { nickname: "story", fullName: "João Vieira", country: "PT", role: "AWPer", rating: 1.17, adr: 75.8, kast: 74.6, kpr: 0.75, dpr: 0.59, impact: 1.15 },
      { nickname: "ewjerkz", fullName: "Michel Magalhães", country: "PT", role: "Entry", rating: 1.14, adr: 82.1, kast: 71.9, kpr: 0.75, dpr: 0.68, impact: 1.21 },
      { nickname: "krazy", fullName: "Adones Nobre", country: "PT", role: "Rifler", rating: 1.07, adr: 73.4, kast: 72.0, kpr: 0.69, dpr: 0.65, impact: 1.04 },
      { nickname: "Jayy2s", fullName: "José Silva", country: "PT", role: "Support", rating: 1.03, adr: 69.2, kast: 73.5, kpr: 0.64, dpr: 0.64, impact: 0.96 },
      { nickname: "MUTiRiS", fullName: "Christopher Fernandes", country: "PT", role: "IGL", rating: 0.98, adr: 66.8, kast: 70.8, kpr: 0.60, dpr: 0.67, impact: 0.92 },
    ],
  },
  // GROUP A (6 teams)
  {
    code: "WBT",
    name: "WBT Academy",
    country: "UA",
    groupName: "Group A",
    seedType: "Open Registration",
    hltvRank: 62,
    vrsRank: 68,
    coach: null,
    primaryColor: "#3b82f6",
    secondaryColor: "#facc15",
    roster: [
      { nickname: "kL1o", fullName: "Oleksandr Zakharchuk", country: "UA", role: "AWPer", rating: 1.16, adr: 75.2, kast: 74.0, kpr: 0.74, dpr: 0.60, impact: 1.14 },
      { nickname: "fl1peR", fullName: "Daniil Salamakha", country: "UA", role: "Entry", rating: 1.12, adr: 80.5, kast: 71.6, kpr: 0.73, dpr: 0.67, impact: 1.16 },
      { nickname: "marat2k", fullName: "Kyryl Samsoniuk", country: "UA", role: "Rifler", rating: 1.09, adr: 76.1, kast: 72.4, kpr: 0.70, dpr: 0.65, impact: 1.07 },
      { nickname: "tired73", fullName: "Andrii Hlushko", country: "UA", role: "Support", rating: 1.04, adr: 69.9, kast: 73.1, kpr: 0.65, dpr: 0.64, impact: 0.97 },
      { nickname: "NxStep", fullName: "Darii Stepovyi", country: "UA", role: "IGL", rating: 0.97, adr: 65.4, kast: 69.8, kpr: 0.59, dpr: 0.67, impact: 0.90 },
    ],
  },
  {
    code: "LC",
    name: "Lazer Cats",
    country: "UA",
    groupName: "Group A",
    seedType: "Open Registration",
    hltvRank: 145,
    vrsRank: 86,
    coach: "monarrrh",
    primaryColor: "#a855f7",
    secondaryColor: "#22d3ee",
    roster: [
      { nickname: "Magic", fullName: "Maksym Melnychuk", country: "UA", role: "AWPer", rating: 1.19, adr: 78.0, kast: 74.2, kpr: 0.76, dpr: 0.60, impact: 1.12 },
      { nickname: "Kiy0o", fullName: "Serhii Savitskyi", country: "UA", role: "Rifler", rating: 1.09, adr: 76.4, kast: 71.8, kpr: 0.70, dpr: 0.66, impact: 1.08 },
      { nickname: "amster", fullName: "Denys Liashenko", country: "UA", role: "Entry", rating: 1.06, adr: 77.2, kast: 70.5, kpr: 0.69, dpr: 0.68, impact: 1.09 },
      { nickname: "nikitea", fullName: "Nikita Chakhovskiy", country: "UA", role: "Support", rating: 1.01, adr: 68.7, kast: 72.1, kpr: 0.63, dpr: 0.65, impact: 0.94 },
      { nickname: "tripex17", fullName: "Denys Haponov", country: "UA", role: "IGL", rating: 0.95, adr: 64.9, kast: 69.0, kpr: 0.58, dpr: 0.68, impact: 0.89 },
    ],
  },
  {
    code: "ZTX",
    name: "ZOTIX",
    country: "UA",
    groupName: "Group A",
    seedType: "Open Registration",
    hltvRank: 154,
    vrsRank: 247,
    coach: "ink mate",
    primaryColor: "#f97316",
    secondaryColor: "#111827",
    roster: [
      { nickname: "byr9", country: "UA", role: "AWPer", rating: 1.10, adr: 73.1, kast: 71.4, kpr: 0.71, dpr: 0.63, impact: 1.07 },
      { nickname: "EsD", country: "UA", role: "Rifler", rating: 1.07, adr: 75.6, kast: 70.9, kpr: 0.69, dpr: 0.66, impact: 1.05 },
      { nickname: "n1neteenn", country: "UA", role: "Entry", rating: 1.03, adr: 74.0, kast: 69.3, kpr: 0.67, dpr: 0.69, impact: 1.04 },
      { nickname: "flee", country: "UA", role: "Support", rating: 0.98, adr: 66.8, kast: 71.0, kpr: 0.61, dpr: 0.66, impact: 0.91 },
      { nickname: "certa1n", country: "UA", role: "IGL", rating: 0.92, adr: 62.5, kast: 67.8, kpr: 0.56, dpr: 0.69, impact: 0.85 },
    ],
  },
  {
    code: "RVX",
    name: "REVENIX",
    country: "UA",
    groupName: "Group A",
    seedType: "Open Registration",
    hltvRank: 298,
    vrsRank: null,
    coach: null,
    primaryColor: "#ef4444",
    secondaryColor: "#1e293b",
    roster: [
      { nickname: "f0rtuna", country: "UA", role: "AWPer", rating: 1.06, adr: 71.5, kast: 70.2, kpr: 0.69, dpr: 0.65, impact: 1.03 },
      { nickname: "petroWUR", country: "UA", role: "Rifler", rating: 1.02, adr: 72.8, kast: 69.5, kpr: 0.66, dpr: 0.67, impact: 0.99 },
      { nickname: "sickaf", country: "UA", role: "Entry", rating: 0.99, adr: 71.0, kast: 68.1, kpr: 0.64, dpr: 0.70, impact: 0.98 },
      { nickname: "decaun", country: "UA", role: "IGL", rating: 0.93, adr: 63.2, kast: 68.4, kpr: 0.57, dpr: 0.69, impact: 0.87 },
      { nickname: "TBA (RVX)", fullName: "A confirmar no evento", country: "WORLD", role: "Support", rating: 0.90, adr: 61.0, kast: 66.0, kpr: 0.55, dpr: 0.71, impact: 0.84, isTba: true },
    ],
  },
  {
    code: "AST",
    name: "ASTRAL",
    country: "EU",
    groupName: "Group A",
    seedType: "Open Registration",
    hltvRank: null,
    vrsRank: null,
    coach: "Rejin",
    primaryColor: "#06b6d4",
    secondaryColor: "#0f172a",
    roster: [
      { nickname: "gxx-", fullName: "Genc Kolgeci", country: "XK", role: "AWPer", rating: 1.11, adr: 78.8, kast: 70.1, kpr: 0.74, dpr: 0.65, impact: 1.07 },
      { nickname: "cej0t", fullName: "Jan Dyl", country: "PL", role: "Rifler", rating: 1.09, adr: 77.4, kast: 71.5, kpr: 0.71, dpr: 0.66, impact: 1.09 },
      { nickname: "Krad", fullName: "Vladislav Kravchenko", country: "RU", role: "Entry", rating: 1.04, adr: 73.9, kast: 70.2, kpr: 0.67, dpr: 0.68, impact: 1.02 },
      { nickname: "swiz", fullName: "Oliwier Janus", country: "PL", role: "Support", rating: 1.00, adr: 68.1, kast: 71.8, kpr: 0.62, dpr: 0.65, impact: 0.94 },
      { nickname: "Boye", fullName: "Jonas Boye Østergaard", country: "DK", role: "IGL", rating: 0.94, adr: 64.0, kast: 68.9, kpr: 0.57, dpr: 0.68, impact: 0.88 },
    ],
  },
  {
    code: "NXT",
    name: "NEXT",
    country: "SE",
    groupName: "Group A",
    seedType: "Open Registration",
    hltvRank: null,
    vrsRank: null,
    coach: null,
    primaryColor: "#eab308",
    secondaryColor: "#1d4ed8",
    roster: [
      { nickname: "FrälsarnN", fullName: "Alvin Arvidsson", country: "SE", role: "AWPer", rating: 1.04, adr: 70.8, kast: 69.7, kpr: 0.68, dpr: 0.66, impact: 1.02 },
      { nickname: "Cermit", fullName: "Liam Weckman", country: "SE", role: "Rifler", rating: 1.01, adr: 72.1, kast: 68.9, kpr: 0.65, dpr: 0.68, impact: 0.98 },
      { nickname: "Axelsson", fullName: "Sixten Axelsson", country: "SE", role: "Entry", rating: 0.97, adr: 69.5, kast: 67.4, kpr: 0.62, dpr: 0.71, impact: 0.95 },
      { nickname: "Nicke06", fullName: "Niklas Svensson", country: "SE", role: "Support", rating: 0.94, adr: 64.8, kast: 68.5, kpr: 0.58, dpr: 0.69, impact: 0.89 },
      { nickname: "AP3LL", fullName: "Måns Apell", country: "SE", role: "IGL", rating: 0.91, adr: 62.1, kast: 67.0, kpr: 0.55, dpr: 0.71, impact: 0.85 },
    ],
  },
  // GROUP B (5 teams)
  {
    code: "RBLS",
    name: "RBLS",
    country: "PT",
    groupName: "Group B",
    seedType: "Open Registration",
    hltvRank: 116,
    vrsRank: 69,
    coach: "horvy",
    primaryColor: "#dc2626",
    secondaryColor: "#f8fafc",
    roster: [
      { nickname: "arrozdoce", fullName: "Rafael Wing", country: "PT", role: "Entry", rating: 1.16, adr: 81.9, kast: 73.0, kpr: 0.75, dpr: 0.65, impact: 1.18 },
      { nickname: "stadodo", fullName: "Renato Gonçalves", country: "PT", role: "AWPer", rating: 1.11, adr: 72.8, kast: 73.6, kpr: 0.71, dpr: 0.60, impact: 1.08 },
      { nickname: "Shr", fullName: "José Gil", country: "PT", role: "Rifler", rating: 1.10, adr: 77.5, kast: 71.9, kpr: 0.71, dpr: 0.66, impact: 1.10 },
      { nickname: "aragornN", fullName: "António Barbosa", country: "PT", role: "Support", rating: 1.02, adr: 68.4, kast: 72.7, kpr: 0.63, dpr: 0.64, impact: 0.95 },
      { nickname: "Icarus", fullName: "Diogo Cruz", country: "PT", role: "IGL", rating: 0.98, adr: 66.2, kast: 71.1, kpr: 0.60, dpr: 0.66, impact: 0.92 },
    ],
  },
  {
    code: "FAM",
    name: "Famalicão",
    country: "PT",
    groupName: "Group B",
    seedType: "Open Registration",
    hltvRank: 102,
    vrsRank: 122,
    coach: "HS",
    primaryColor: "#2563eb",
    secondaryColor: "#ffffff",
    roster: [
      { nickname: "rafaxF", country: "PT", role: "Rifler", rating: 1.11, adr: 77.8, kast: 72.2, kpr: 0.72, dpr: 0.65, impact: 1.10 },
      { nickname: "opdust", country: "PT", role: "AWPer", rating: 1.08, adr: 71.6, kast: 72.8, kpr: 0.70, dpr: 0.62, impact: 1.05 },
      { nickname: "seabraez", country: "PT", role: "Entry", rating: 1.05, adr: 75.1, kast: 70.7, kpr: 0.68, dpr: 0.68, impact: 1.06 },
      { nickname: "Moretz", country: "PT", role: "Support", rating: 1.00, adr: 68.0, kast: 71.5, kpr: 0.62, dpr: 0.65, impact: 0.93 },
      { nickname: "snapy", country: "PT", role: "IGL", rating: 0.96, adr: 65.1, kast: 70.0, kpr: 0.59, dpr: 0.67, impact: 0.90 },
    ],
  },
  {
    code: "BIGA",
    name: "BIG Academy",
    country: "EU",
    groupName: "Group B",
    seedType: "Open Registration",
    hltvRank: 105,
    vrsRank: 319,
    coach: "sprayxd",
    primaryColor: "#f59e0b",
    secondaryColor: "#18181b",
    roster: [
      { nickname: "Maden", fullName: "Pavle Bošković", country: "ME", role: "Entry", rating: 1.15, adr: 82.6, kast: 72.1, kpr: 0.75, dpr: 0.67, impact: 1.20 },
      { nickname: "prosus", fullName: "David Hesse", country: "DE", role: "Rifler", rating: 1.08, adr: 75.4, kast: 71.6, kpr: 0.70, dpr: 0.65, impact: 1.06 },
      { nickname: "doni", fullName: "Anton Savienkov", country: "UA", role: "AWPer", rating: 1.06, adr: 70.9, kast: 71.8, kpr: 0.69, dpr: 0.63, impact: 1.04 },
      { nickname: "aZe", fullName: "Asim Khodzhaev", country: "TM", role: "Lurker", rating: 1.02, adr: 70.2, kast: 71.0, kpr: 0.65, dpr: 0.65, impact: 0.97 },
      { nickname: "Hrdina", fullName: "Nikolas Hutira", country: "SK", role: "IGL", rating: 0.95, adr: 64.5, kast: 69.2, kpr: 0.58, dpr: 0.68, impact: 0.89 },
    ],
  },
  {
    code: "ABT",
    name: "ABT",
    country: "PT",
    groupName: "Group B",
    seedType: "Open Registration",
    hltvRank: 137,
    vrsRank: 177,
    coach: null,
    primaryColor: "#10b981",
    secondaryColor: "#064e3b",
    roster: [
      { nickname: "blaze", country: "PT", role: "Entry", rating: 1.07, adr: 76.2, kast: 70.4, kpr: 0.70, dpr: 0.67, impact: 1.07 },
      { nickname: "Ruy2k", country: "PT", role: "AWPer", rating: 1.04, adr: 69.8, kast: 71.2, kpr: 0.67, dpr: 0.63, impact: 1.02 },
      { nickname: "BeiranZz", country: "PT", role: "Rifler", rating: 1.01, adr: 71.9, kast: 69.8, kpr: 0.65, dpr: 0.67, impact: 0.99 },
      { nickname: "hK", country: "PT", role: "Support", rating: 0.97, adr: 66.0, kast: 70.5, kpr: 0.60, dpr: 0.66, impact: 0.91 },
      { nickname: "ThozoR", country: "PT", role: "IGL", rating: 0.93, adr: 63.4, kast: 68.7, kpr: 0.57, dpr: 0.68, impact: 0.87 },
    ],
  },
  {
    code: "SF",
    name: "SemperFi",
    country: "AU",
    groupName: "Group B",
    seedType: "Open Registration",
    hltvRank: null,
    vrsRank: null,
    coach: null,
    primaryColor: "#6366f1",
    secondaryColor: "#e0e7ff",
    roster: [
      { nickname: "74LOR", fullName: "Jae Webb", country: "AU", role: "Rifler", rating: 1.08, adr: 76.8, kast: 71.1, kpr: 0.70, dpr: 0.66, impact: 1.08 },
      { nickname: "SaVage", fullName: "James Savage", country: "AU", role: "AWPer", rating: 1.03, adr: 69.4, kast: 70.6, kpr: 0.67, dpr: 0.64, impact: 1.01 },
      { nickname: "miwo", fullName: "Miro Marjanovic", country: "ME", role: "Entry", rating: 1.00, adr: 71.2, kast: 69.0, kpr: 0.64, dpr: 0.69, impact: 0.99 },
      { nickname: "7Kick", fullName: "Cristian Dragos Radut", country: "RO", role: "Support", rating: 0.96, adr: 65.5, kast: 69.8, kpr: 0.60, dpr: 0.67, impact: 0.91 },
      { nickname: "zune", fullName: "Jye Pollock", country: "AU", role: "IGL", rating: 0.92, adr: 62.7, kast: 68.0, kpr: 0.56, dpr: 0.70, impact: 0.86 },
    ],
  },
];

async function seed() {
  console.log("Seeding Roman Imperium Cup X Fantasy database...");

  const existing = await db
    .select()
    .from(tournaments)
    .where(eq(tournaments.hltvId, 9481))
    .limit(1);

  if (existing.length > 0) {
    console.log("Tournament #9481 already seeded. Skipping.");
    return;
  }

  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (!adminPassword || adminPassword.length < 16 || Buffer.byteLength(adminPassword) > 72) {
    throw new Error("SEED_ADMIN_PASSWORD must be at least 16 characters and at most 72 bytes.");
  }

  // 1. Tournament
  const [tournament] = await db
    .insert(tournaments)
    .values({
      hltvId: 9481,
      slug: "roman-imperium-cup-x",
      name: "Roman Imperium Cup X",
      location: "SAW Esports Arena, Vila Nova de Gaia",
      country: "PT",
      prizePool: 13884,
      startDate: "2026-12-16",
      endDate: "2026-12-19",
      status: "live",
      draftLocked: false,
      currentStage: "Group Stage",
      budgetCap: 1000000,
      maxPerTeam: 2,
      pricingConfig: DEFAULT_PRICING_CONFIG,
    })
    .returning();

  // 2. Teams & Players
  const teamIdByCode = new Map<string, number>();
  const playerIdByNick = new Map<string, number>();

  for (const t of RIC_X_TEAMS) {
    const [insertedTeam] = await db
      .insert(teams)
      .values({
        tournamentId: tournament.id,
        code: t.code,
        name: t.name,
        country: t.country,
        groupName: t.groupName,
        seedType: t.seedType,
        hltvRank: t.hltvRank,
        vrsRank: t.vrsRank,
        coach: t.coach,
        primaryColor: t.primaryColor,
        secondaryColor: t.secondaryColor,
      })
      .returning();

    teamIdByCode.set(t.code, insertedTeam.id);

    for (const p of t.roster) {
      const [insertedPlayer] = await db
        .insert(players)
        .values({
          tournamentId: tournament.id,
          teamId: insertedTeam.id,
          nickname: p.nickname,
          fullName: p.fullName ?? null,
          country: p.country,
          primaryRole: p.role,
          rating: p.rating,
          adr: p.adr,
          kast: p.kast,
          kpr: p.kpr,
          dpr: p.dpr,
          impact: p.impact,
          isTba: Boolean(p.isTba),
          active: true,
        })
        .returning();

      playerIdByNick.set(p.nickname, insertedPlayer.id);
    }
  }

  // 3. Calculate balanced prices via real pricing engine
  await recalculateTournamentPrices(tournament.id, DEFAULT_PRICING_CONFIG);
  const allPlayers = await db
    .select()
    .from(players)
    .where(eq(players.tournamentId, tournament.id));
  const priceByNick = new Map(allPlayers.map((p) => [p.nickname, p.price]));

  // 4. Matches (real HLTV Group A & Group B Day 1 + Playoffs brackets)
  const tid = (code: string) => teamIdByCode.get(code)!;

  const [m1] = await db
    .insert(matches)
    .values({
      tournamentId: tournament.id,
      hltvMatchId: 2401207,
      stage: "Group A",
      bestOf: 1,
      mapName: "Anubis",
      teamAId: tid("NXT"),
      teamBId: tid("WBT"),
      scoreA: 1,
      scoreB: 13,
      roundsA: 1,
      roundsB: 13,
      winnerTeamId: tid("WBT"),
      status: "finished",
      scheduledAt: "16/12/2026 10:40",
    })
    .returning();

  const [m2] = await db
    .insert(matches)
    .values({
      tournamentId: tournament.id,
      hltvMatchId: 2401209,
      stage: "Group A",
      bestOf: 1,
      mapName: "Ancient",
      teamAId: tid("LC"),
      teamBId: tid("AST"),
      scoreA: 13,
      scoreB: 9,
      roundsA: 13,
      roundsB: 9,
      winnerTeamId: tid("LC"),
      status: "finished",
      scheduledAt: "16/12/2026 11:45",
    })
    .returning();

  const scheduledList = [
    { stage: "Group A", bo: 1, map: "Mirage", a: "WBT", b: "ZTX", at: "16/12/2026 11:45", hltv: 2401208 },
    { stage: "Group A", bo: 1, map: "Inferno", a: "NXT", b: "RVX", at: "16/12/2026 11:45", hltv: 2401210 },
    { stage: "Group A", bo: 1, map: "Dust2", a: "NXT", b: "LC", at: "16/12/2026 13:00", hltv: 2401211 },
    { stage: "Group A", bo: 1, map: "Nuke", a: "AST", b: "ZTX", at: "16/12/2026 13:00", hltv: 2401212 },
    { stage: "Group A", bo: 1, map: "Anubis", a: "WBT", b: "LC", at: "16/12/2026 14:15", hltv: 2401213 },
    { stage: "Group A", bo: 1, map: "Ancient", a: "RVX", b: "ZTX", at: "16/12/2026 14:15", hltv: 2401214 },
    { stage: "Group A", bo: 1, map: "Mirage", a: "NXT", b: "AST", at: "16/12/2026 15:15", hltv: 2401215 },
    { stage: "Group B", bo: 1, map: "Ancient", a: "RBLS", b: "BIGA", at: "16/12/2026 17:00", hltv: 2401220 },
    { stage: "Group B", bo: 1, map: "Mirage", a: "FAM", b: "SF", at: "16/12/2026 17:00", hltv: 2401221 },
    { stage: "Group B", bo: 1, map: "Inferno", a: "RBLS", b: "SF", at: "16/12/2026 18:15", hltv: 2401222 },
    { stage: "Group B", bo: 1, map: "Anubis", a: "BIGA", b: "ABT", at: "16/12/2026 18:15", hltv: 2401223 },
    { stage: "Group B", bo: 1, map: "Nuke", a: "RBLS", b: "ABT", at: "16/12/2026 19:30", hltv: 2401224 },
    { stage: "Group B", bo: 1, map: "Dust2", a: "FAM", b: "BIGA", at: "16/12/2026 19:30", hltv: 2401225 },
    { stage: "Group B", bo: 1, map: "Inferno", a: "FAM", b: "ABT", at: "16/12/2026 20:45", hltv: 2401226 },
    { stage: "Group B", bo: 1, map: "Mirage", a: "RBLS", b: "FAM", at: "16/12/2026 22:00", hltv: 2401227 },
  ];

  await db.insert(matches).values(
    scheduledList.map((m) => ({
      tournamentId: tournament.id,
      hltvMatchId: m.hltv,
      stage: m.stage,
      bestOf: m.bo,
      mapName: m.map,
      teamAId: tid(m.a),
      teamBId: tid(m.b),
      status: "scheduled",
      scheduledAt: m.at,
    }))
  );

  // Playoffs placeholders (M80 & SAW high seeds)
  await db.insert(matches).values([
    {
      tournamentId: tournament.id,
      stage: "Playoffs UB",
      bestOf: 3,
      teamAId: tid("M80"),
      teamBId: null,
      teamBLabel: "3º Grupo A",
      status: "scheduled",
      scheduledAt: "17/12/2026 13:00",
    },
    {
      tournamentId: tournament.id,
      stage: "Playoffs UB",
      bestOf: 3,
      teamAId: tid("SAW"),
      teamBId: null,
      teamBLabel: "3º Grupo B",
      status: "scheduled",
      scheduledAt: "17/12/2026 16:30",
    },
    {
      tournamentId: tournament.id,
      stage: "Grand Final",
      bestOf: 3,
      teamAId: null,
      teamBId: null,
      teamALabel: "Vencedor UB Final",
      teamBLabel: "Vencedor LB Final",
      status: "scheduled",
      scheduledAt: "19/12/2026 18:00",
    },
  ]);

  // 5. Realistic Player Stats for the 2 finished Day 1 matches
  const m1Stats = [
    // WBT Academy (won 13-1 on Anubis)
    { nick: "kL1o", team: "WBT", k: 17, d: 4, a: 3, fa: 2, adr: 112.4, kast: 92.9, r: 1.94, ok: 4, awp: 10, cl: 1, mk: 5 },
    { nick: "fl1peR", team: "WBT", k: 15, d: 6, a: 4, fa: 1, adr: 106.8, kast: 85.7, r: 1.72, ok: 5, awp: 0, cl: 0, mk: 4 },
    { nick: "marat2k", team: "WBT", k: 13, d: 5, a: 5, fa: 2, adr: 91.5, kast: 92.9, r: 1.58, ok: 2, awp: 0, cl: 0, mk: 3 },
    { nick: "tired73", team: "WBT", k: 10, d: 6, a: 7, fa: 4, adr: 78.2, kast: 85.7, r: 1.32, ok: 1, awp: 0, cl: 0, mk: 2 },
    { nick: "NxStep", team: "WBT", k: 9, d: 7, a: 6, fa: 3, adr: 69.0, kast: 78.6, r: 1.18, ok: 0, awp: 0, cl: 0, mk: 1 },
    // NEXT (lost 1-13)
    { nick: "FrälsarnN", team: "NXT", k: 8, d: 13, a: 1, fa: 0, adr: 62.3, kast: 50.0, r: 0.72, ok: 1, awp: 4, cl: 0, mk: 1 },
    { nick: "Cermit", team: "NXT", k: 6, d: 13, a: 2, fa: 1, adr: 54.1, kast: 42.9, r: 0.58, ok: 1, awp: 0, cl: 0, mk: 1 },
    { nick: "Axelsson", team: "NXT", k: 5, d: 14, a: 2, fa: 0, adr: 51.0, kast: 42.9, r: 0.51, ok: 0, awp: 0, cl: 0, mk: 0 },
    { nick: "Nicke06", team: "NXT", k: 5, d: 12, a: 3, fa: 1, adr: 46.8, kast: 50.0, r: 0.54, ok: 0, awp: 0, cl: 0, mk: 0 },
    { nick: "AP3LL", team: "NXT", k: 4, d: 12, a: 1, fa: 0, adr: 39.2, kast: 35.7, r: 0.43, ok: 0, awp: 0, cl: 0, mk: 0 },
  ];

  const m2Stats = [
    // Lazer Cats (won 13-9 on Ancient)
    { nick: "Magic", team: "LC", k: 22, d: 11, a: 4, fa: 1, adr: 95.6, kast: 81.8, r: 1.56, ok: 4, awp: 11, cl: 1, mk: 6 },
    { nick: "Kiy0o", team: "LC", k: 18, d: 13, a: 5, fa: 2, adr: 86.2, kast: 77.3, r: 1.31, ok: 3, awp: 0, cl: 0, mk: 4 },
    { nick: "amster", team: "LC", k: 16, d: 15, a: 4, fa: 1, adr: 79.4, kast: 72.7, r: 1.14, ok: 5, awp: 0, cl: 0, mk: 3 },
    { nick: "nikitea", team: "LC", k: 13, d: 12, a: 7, fa: 4, adr: 68.9, kast: 81.8, r: 1.09, ok: 1, awp: 0, cl: 0, mk: 2 },
    { nick: "tripex17", team: "LC", k: 10, d: 14, a: 6, fa: 2, adr: 59.8, kast: 68.2, r: 0.91, ok: 0, awp: 0, cl: 0, mk: 1 },
    // ASTRAL (lost 9-13)
    { nick: "gxx-", team: "AST", k: 19, d: 15, a: 2, fa: 0, adr: 84.5, kast: 72.7, r: 1.21, ok: 3, awp: 9, cl: 1, mk: 5 },
    { nick: "cej0t", team: "AST", k: 16, d: 16, a: 4, fa: 1, adr: 81.0, kast: 68.2, r: 1.04, ok: 2, awp: 0, cl: 0, mk: 3 },
    { nick: "Krad", team: "AST", k: 12, d: 17, a: 5, fa: 2, adr: 66.7, kast: 63.6, r: 0.86, ok: 2, awp: 0, cl: 0, mk: 2 },
    { nick: "swiz", team: "AST", k: 10, d: 15, a: 6, fa: 3, adr: 61.3, kast: 68.2, r: 0.84, ok: 1, awp: 0, cl: 0, mk: 1 },
    { nick: "Boye", team: "AST", k: 8, d: 16, a: 4, fa: 1, adr: 52.4, kast: 59.1, r: 0.69, ok: 1, awp: 0, cl: 0, mk: 1 },
  ];

  await ensureFantasyBoosterSchema();
  // Synthetic examples only: never assign a provider ID to these games.
  for(const [game,lines,rounds] of [[m1,m1Stats,14],[m2,m2Stats,22]] as const){
    const rows=lines.map((s,i)=>{
      const wins=[0,0,0,0,0]; if(s.cl)wins[s.nick==='Magic'?2:s.nick==='kL1o'?1:0]=s.cl;
      const attempts=wins.map((w,j)=>w+Number(j===(i%4)&&i>0));
      const duels={wins,attempts};
      const details={duels,clutchesWon:s.cl-wins[0],tradeKills:Math.floor(s.k/4),tradedDeaths:Math.floor(s.d/3),flashAssists:s.fa,damageAssists:s.a-s.fa,smgKills:i===1?3:0,shotgunKills:0,grenadeKills:Number(i===2),savedLostRounds:i===6?3:0,knifeKills:0,zeusKills:0,quadRounds:Number(i===0),bestPistolRound:i===0||i===2};
      return {matchId:game.id,playerId:playerIdByNick.get(s.nick)!,teamId:tid(s.team),kills:s.k,deaths:s.d,assists:s.a,flashAssists:s.fa,adr:s.adr,kast:s.kast,rating:s.r,openingKills:s.ok,awpKills:s.awp,clutches:s.cl,multiKills:s.mk,roleMetrics:{source:'demo' as const,duels,roundsPlayed:rounds,headshots:Math.round(s.k*(s.awp?.28:.56)),supportRounds:s.a,smgKills:details.smgKills,shotgunKills:0,tRating:+(s.r-.05).toFixed(2),ctRating:+(s.r+.05).toFixed(2),mapDetails:{1:details}}};
    });
    await db.insert(matchPlayerStats).values(rows);
    const flags=deriveMapPlacementFlags(rows.map(s=>({...s,headshots:s.roleMetrics.headshots})));
    await db.insert(matchMapPlayerStats).values(rows.map((s,i)=>({matchId:s.matchId,teamId:s.teamId,playerId:s.playerId,mapNumber:1,mapName:game.mapName!,roundsPlayed:rounds,kills:s.kills,deaths:s.deaths,assists:s.assists,kastRounds:Math.round(s.kast*rounds/100),headshots:s.roleMetrics.headshots,...s.roleMetrics.mapDetails[1],topOfScoreboard:flags[i].topOfScoreboard,bottomOfScoreboard:flags[i].bottomOfScoreboard,aimBot:flags[i].aimBot})));
  }

  // 6. Users (Admin + Demo User + 10 Community Managers)
  const adminHash = await bcrypt.hash(adminPassword, 10);
  const demoHash = await bcrypt.hash(randomBytes(32).toString("hex"), 10);

  const userSeeds = [
    { username: "ImperiumAdmin", email: "admin@romanimperium.pt", hash: adminHash, role: "admin", country: "PT" },
    { username: "GaiaFragger", email: "jogador@romanimperium.pt", hash: demoHash, role: "user", country: "PT" },
    { username: "TugaAWP", email: "tugaawp@example.com", hash: demoHash, role: "user", country: "PT" },
    { username: "DouroClutch", email: "douro@example.com", hash: demoHash, role: "user", country: "PT" },
    { username: "InvictaCS", email: "invicta@example.com", hash: demoHash, role: "user", country: "PT" },
    { username: "VilaNovaPeek", email: "vilanova@example.com", hash: demoHash, role: "user", country: "PT" },
    { username: "KyivSniper", email: "kyiv@example.com", hash: demoHash, role: "user", country: "UA" },
    { username: "LisboaLurker", email: "lisboa@example.com", hash: demoHash, role: "user", country: "PT" },
    { username: "BragaIGL", email: "braga@example.com", hash: demoHash, role: "user", country: "PT" },
    { username: "MinhoEntry", email: "minho@example.com", hash: demoHash, role: "user", country: "PT" },
    { username: "BerlinEco", email: "berlin@example.com", hash: demoHash, role: "user", country: "DE" },
    { username: "AlgarveAce", email: "algarve@example.com", hash: demoHash, role: "user", country: "PT" },
  ];

  const insertedUsers = await db
    .insert(users)
    .values(
      userSeeds.map((u) => ({
        username: u.username,
        email: u.email,
        passwordHash: u.hash,
        role: u.role,
        country: u.country,
      }))
    )
    .returning();

  const uid = (username: string) =>
    insertedUsers.find((u) => u.username === username)!.id;

  // 7. Fantasy Rosters (every single roster strictly valid under $1,000,000 & max 2/team!)
  const rosterSeeds: {
    user: string;
    name: string;
    captain: string;
    b1?: [string, string];
    b2?: [string, string];
    picks: [string, string][];
  }[] = [
    {
      user: "GaiaFragger",
      name: "Legião de Gaia",
      captain: "Magic",
      b1: ["PISTOL_KING", "kL1o"],
      b2: ["KAST_WALL", "arrozdoce"],
      picks: [
        ["story", "Defender"],
        ["Magic", "Main AWP"],
        ["arrozdoce", "Entry Fragger"],
        ["kL1o", "Fragger"],
        ["ThozoR", "IGL"],
      ],
    },
    {
      user: "KyivSniper",
      name: "UA Academy Stack",
      captain: "kL1o",
      b1: ["DOUBLE_RATING", "kL1o"],
      picks: [
        ["kL1o", "Main AWP"],
        ["fl1peR", "Entry Fragger"],
        ["Magic", "Fragger"],
        ["nikitea", "Support"],
        ["Boye", "IGL"],
      ],
    },
    {
      user: "TugaAWP",
      name: "Força SAW & RBLS",
      captain: "story",
      b1: ["KAST_WALL", "tired73"],
      picks: [
        ["story", "Main AWP"],
        ["MUTiRiS", "IGL"],
        ["arrozdoce", "Entry Fragger"],
        ["tired73", "Support"],
        ["Kiy0o", "Fragger"],
      ],
    },
    {
      user: "DouroClutch",
      name: "Douro Five",
      captain: "fl1peR",
      b1: ["PISTOL_KING", "marat2k"],
      picks: [
        ["fl1peR", "Entry Fragger"],
        ["marat2k", "Fragger"],
        ["gxx-", "Main AWP"],
        ["swiz", "Support"],
        ["zune", "IGL"],
      ],
    },
    {
      user: "InvictaCS",
      name: "Invicta Imperium",
      captain: "Lake",
      picks: [
        ["Lake", "Entry Fragger"],
        ["s1n", "IGL"],
        ["Magic", "Main AWP"],
        ["hK", "Support"],
        ["AP3LL", "Lurker"],
      ],
    },
    {
      user: "VilaNovaPeek",
      name: "Arena Rush B",
      captain: "ewjerkz",
      picks: [
        ["ewjerkz", "Entry Fragger"],
        ["Jayy2s", "Support"],
        ["stadodo", "Main AWP"],
        ["NxStep", "IGL"],
        ["74LOR", "Fragger"],
      ],
    },
    {
      user: "LisboaLurker",
      name: "Tagus Tacticians",
      captain: "gxx-",
      b1: ["INSURANCE", "cej0t"],
      picks: [
        ["slaxz-", "Defender"],
        ["gxx-", "Main AWP"],
        ["cej0t", "Fragger"],
        ["flee", "Support"],
        ["certa1n", "IGL"],
      ],
    },
    {
      user: "BragaIGL",
      name: "Minho & Gaia",
      captain: "rafaxF",
      picks: [
        ["rafaxF", "Fragger"],
        ["opdust", "Main AWP"],
        ["amster", "Entry Fragger"],
        ["Moretz", "Support"],
        ["snapy", "IGL"],
      ],
    },
    {
      user: "BerlinEco",
      name: "DE/ME Firepower",
      captain: "Maden",
      picks: [
        ["Maden", "Entry Fragger"],
        ["prosus", "Fragger"],
        ["doni", "Main AWP"],
        ["krazy", "Lurker"],
        ["decaun", "IGL"],
      ],
    },
    {
      user: "MinhoEntry",
      name: "Tuga Value Mix",
      captain: "Shr",
      picks: [
        ["Shr", "Fragger"],
        ["Icarus", "IGL"],
        ["blaze", "Entry Fragger"],
        ["Ruy2k", "Main AWP"],
        ["BeiranZz", "Support"],
      ],
    },
    {
      user: "AlgarveAce",
      name: "Nordic & Aussie Mix",
      captain: "FrälsarnN",
      picks: [
        ["FrälsarnN", "Main AWP"],
        ["Cermit", "Fragger"],
        ["SaVage", "Clutch"],
        ["7Kick", "Support"],
        ["tripex17", "IGL"],
      ],
    },
    {
      user: "ImperiumAdmin",
      name: "Staff RIC X",
      captain: "Swisher",
      picks: [
        ["Swisher", "Fragger"],
        ["JBa", "Lurker"],
        ["byr9", "Main AWP"],
        ["tired73", "Support"],
        ["Hrdina", "IGL"],
      ],
    },
  ];

  // Auto-trim if any sample accidentally violates max 2/team (BerlinEco had 3 BIGA) or $1M cap
  const sortedCheapest = [...allPlayers]
    .filter((p) => !p.isTba)
    .sort((a, b) => a.price - b.price);
  const playerById = new Map(allPlayers.map((p) => [p.id, p]));

  for (const rs of rosterSeeds) {
    let picks = rs.picks
      .map(([nick, role]) => ({
        id: playerIdByNick.get(nick)!,
        nick,
        role,
        price: priceByNick.get(nick)!,
        teamId: playerById.get(playerIdByNick.get(nick)!)!.teamId,
      }))
      .filter((p) => Boolean(p.id));

    // Enforce max 2 per team
    const tCount = new Map<number, number>();
    const chosenIds = new Set<number>();
    picks = picks.map((p) => {
      const c = tCount.get(p.teamId) ?? 0;
      if (c < 2 && !chosenIds.has(p.id)) {
        tCount.set(p.teamId, c + 1);
        chosenIds.add(p.id);
        return p;
      }
      const repl = sortedCheapest.find(
        (cand) => !chosenIds.has(cand.id) && (tCount.get(cand.teamId) ?? 0) < 2
      )!;
      tCount.set(repl.teamId, (tCount.get(repl.teamId) ?? 0) + 1);
      chosenIds.add(repl.id);
      return { id: repl.id, nick: repl.nickname, role: p.role, price: repl.price, teamId: repl.teamId };
    });

    // Enforce <= $1,000,000 cap
    while (picks.reduce((a, b) => a + b.price, 0) > 1000000) {
      picks.sort((a, b) => b.price - a.price);
      const removed = picks.shift()!;
      chosenIds.delete(removed.id);
      tCount.set(removed.teamId, (tCount.get(removed.teamId) ?? 1) - 1);
      const repl = sortedCheapest.find(
        (cand) => !chosenIds.has(cand.id) && (tCount.get(cand.teamId) ?? 0) < 2
      )!;
      chosenIds.add(repl.id);
      tCount.set(repl.teamId, (tCount.get(repl.teamId) ?? 0) + 1);
      picks.push({ id: repl.id, nick: repl.nickname, role: removed.role, price: repl.price, teamId: repl.teamId });
    }

    const totalSpent = picks.reduce((a, b) => a + b.price, 0);
    const capId =
      picks.find((p) => p.nick === rs.captain)?.id ?? picks[0].id;
    const [roster] = await db
      .insert(fantasyRosters)
      .values({
        tournamentId: tournament.id,
        userId: uid(rs.user),
        name: rs.name,
        totalSpent,
        captainPlayerId: capId,
        isComplete: picks.length === 5,
      })
      .returning();

    await db.insert(fantasyRosterPlayers).values(
      picks.map((p, idx) => ({
        rosterId: roster.id,
        playerId: p.id,
        slotIndex: idx,
        assignedRole: p.role,
        purchasePrice: p.price,
      }))
    );
  }

  // 8. Leagues
  const [globalLeague] = await db
    .insert(leagues)
    .values({
      tournamentId: tournament.id,
      name: "Liga Global Oficial — RIC X",
      description: "Classificação aberta a todos os jogadores da Roman Imperium Cup X Fantasy.",
      inviteCode: "RICX-GLOBAL",
      isPublic: true,
      ownerId: uid("ImperiumAdmin"),
    })
    .returning();

  const [ptLeague] = await db
    .insert(leagues)
    .values({
      tournamentId: tournament.id,
      name: "Comunidade PT CS2",
      description: "Liga pública dedicada à comunidade portuguesa de Counter-Strike 2.",
      inviteCode: "PTCS2-2026",
      isPublic: true,
      ownerId: uid("GaiaFragger"),
    })
    .returning();

  const [vipLeague] = await db
    .insert(leagues)
    .values({
      tournamentId: tournament.id,
      name: "SAW Esports Arena VIP",
      description: "Liga privada para quem está a acompanhar a LAN em Vila Nova de Gaia.",
      inviteCode: `GAIA-${randomBytes(6).toString("hex").toUpperCase()}`,
      isPublic: false,
      ownerId: uid("ImperiumAdmin"),
    })
    .returning();

  await db.insert(leagueMembers).values([
    ...insertedUsers.map((u) => ({ leagueId: globalLeague.id, userId: u.id })),
    ...["GaiaFragger", "TugaAWP", "DouroClutch", "InvictaCS", "VilaNovaPeek", "LisboaLurker", "BragaIGL", "MinhoEntry", "AlgarveAce"].map(
      (un) => ({ leagueId: ptLeague.id, userId: uid(un) })
    ),
    ...["ImperiumAdmin", "GaiaFragger", "TugaAWP", "InvictaCS"].map((un) => ({
      leagueId: vipLeague.id,
      userId: uid(un),
    })),
  ]);

  // 9. Recalculate real standings & fantasy points from the 2 finished matches
  await recalculateStandingsAndScores(tournament.id);

  console.log(
    `Done! Seeded ${RIC_X_TEAMS.length} teams, ${allPlayers.length} players, 22 matches, ${insertedUsers.length} managers, 3 leagues.`
  );
}

seed()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
