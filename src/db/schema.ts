import {
  pgTable,
  serial,
  text,
  integer,
  real,
  boolean,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import type { FantasyRoleMetrics } from "../lib/scoring";

export interface PricingConfig {
  wRating: number;
  wTeamRank: number;
  wAdrKast: number;
  wRoleStage: number;
  minPrice: number;
  maxPrice: number;
  targetAvg: number;
  highSeedBonus: number;
  awpStarBonus: number;
  iglSupportPenalty: number;
}

export const DEFAULT_PRICING_CONFIG: PricingConfig = {
  wRating: 44,
  wTeamRank: 30,
  wAdrKast: 14,
  wRoleStage: 12,
  minPrice: 158000,
  maxPrice: 242000,
  targetAvg: 196000,
  highSeedBonus: 0.08,
  awpStarBonus: 0.04,
  iglSupportPenalty: -0.05,
};

export interface PriceBreakdown {
  ratingNorm: number;
  teamRankNorm: number;
  adrKastNorm: number;
  roleStageNorm: number;
  composite: number;
  ratingDelta: number;
  teamDelta: number;
  adrKastDelta: number;
  roleStageDelta: number;
  expectedPts: number;
  valueIndex: number;
  effectiveRank: number;
}

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role").notNull().default("user"), // 'user' | 'admin'
  country: text("country").notNull().default("PT"),
  twitchId: text("twitch_id").unique(),
  twitchLogin: text("twitch_login"),
  avatarUrl: text("avatar_url"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: serial("id").primaryKey(),
    tokenHash: text("token_hash").notNull().unique(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("sessions_user_idx").on(table.userId)]
);

export const tournaments = pgTable("tournaments", {
  id: serial("id").primaryKey(),
  hltvId: integer("hltv_id").notNull().unique(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  location: text("location").notNull(),
  country: text("country").notNull().default("PT"),
  prizePool: integer("prize_pool").notNull().default(13884),
  startDate: text("start_date").notNull(),
  endDate: text("end_date").notNull(),
  status: text("status").notNull().default("live"), // 'upcoming' | 'live' | 'finished'
  draftLocked: boolean("draft_locked").notNull().default(false),
  currentStage: text("current_stage").notNull().default("Group Stage"),
  budgetCap: integer("budget_cap").notNull().default(1000000),
  maxPerTeam: integer("max_per_team").notNull().default(2),
  pricingConfig: jsonb("pricing_config")
    .$type<PricingConfig>()
    .notNull()
    .default(DEFAULT_PRICING_CONFIG),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const teams = pgTable(
  "teams",
  {
    id: serial("id").primaryKey(),
    tournamentId: integer("tournament_id")
      .notNull()
      .references(() => tournaments.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    name: text("name").notNull(),
    country: text("country").notNull(),
    groupName: text("group_name").notNull(), // 'Group A' | 'Group B' | 'Playoffs'
    seedType: text("seed_type").notNull().default("Open Registration"),
    hltvRank: integer("hltv_rank"),
    vrsRank: integer("vrs_rank"),
    coach: text("coach"),
    primaryColor: text("primary_color").notNull().default("#2d6da3"),
    secondaryColor: text("secondary_color").notNull().default("#4b8bc7"),
    wins: integer("wins").notNull().default(0),
    losses: integer("losses").notNull().default(0),
    roundDiff: integer("round_diff").notNull().default(0),
    points: integer("points").notNull().default(0),
  },
  (table) => [
    uniqueIndex("teams_tournament_code_idx").on(table.tournamentId, table.code),
  ]
);

export const players = pgTable(
  "players",
  {
    id: serial("id").primaryKey(),
    tournamentId: integer("tournament_id")
      .notNull()
      .references(() => tournaments.id, { onDelete: "cascade" }),
    teamId: integer("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    nickname: text("nickname").notNull(),
    fullName: text("full_name"),
    photoUrl: text("photo_url"),
    country: text("country").notNull(),
    primaryRole: text("primary_role").notNull().default("Rifler"),
    rating: real("rating").notNull().default(1.0),
    adr: real("adr").notNull().default(72.0),
    kast: real("kast").notNull().default(70.0),
    kpr: real("kpr").notNull().default(0.66),
    dpr: real("dpr").notNull().default(0.67),
    impact: real("impact").notNull().default(1.0),
    price: integer("price").notNull().default(190000),
    basePrice: integer("base_price").notNull().default(190000),
    priceOverride: integer("price_override"),
    priceBreakdown: jsonb("price_breakdown").$type<PriceBreakdown>(),
    expectedPoints: real("expected_points").notNull().default(8.0),
    fantasyPointsTotal: integer("fantasy_points_total").notNull().default(0),
    isTba: boolean("is_tba").notNull().default(false),
    active: boolean("active").notNull().default(true),
  },
  (table) => [
    index("players_tournament_idx").on(table.tournamentId),
    index("players_team_idx").on(table.teamId),
  ]
);

export const matches = pgTable(
  "matches",
  {
    id: serial("id").primaryKey(),
    tournamentId: integer("tournament_id")
      .notNull()
      .references(() => tournaments.id, { onDelete: "cascade" }),
    hltvMatchId: integer("hltv_match_id"),
    stage: text("stage").notNull(), // 'Group A' | 'Group B' | 'Playoffs UB' | 'Playoffs LB' | 'Grand Final'
    bestOf: integer("best_of").notNull().default(1),
    mapName: text("map_name"),
    teamAId: integer("team_a_id").references(() => teams.id, {
      onDelete: "set null",
    }),
    teamBId: integer("team_b_id").references(() => teams.id, {
      onDelete: "set null",
    }),
    teamALabel: text("team_a_label"),
    teamBLabel: text("team_b_label"),
    scoreA: integer("score_a").notNull().default(0),
    scoreB: integer("score_b").notNull().default(0),
    roundsA: integer("rounds_a").notNull().default(0),
    roundsB: integer("rounds_b").notNull().default(0),
    winnerTeamId: integer("winner_team_id").references(() => teams.id, {
      onDelete: "set null",
    }),
    status: text("status").notNull().default("scheduled"), // 'scheduled' | 'live' | 'finished'
    scheduledAt: text("scheduled_at").notNull(),
  },
  (table) => [index("matches_tournament_idx").on(table.tournamentId)]
);

export const matchPlayerStats = pgTable(
  "match_player_stats",
  {
    id: serial("id").primaryKey(),
    matchId: integer("match_id")
      .notNull()
      .references(() => matches.id, { onDelete: "cascade" }),
    playerId: integer("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    teamId: integer("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    kills: integer("kills").notNull().default(0),
    deaths: integer("deaths").notNull().default(0),
    assists: integer("assists").notNull().default(0),
    flashAssists: integer("flash_assists").notNull().default(0),
    adr: real("adr").notNull().default(0),
    kast: real("kast").notNull().default(0),
    rating: real("rating").notNull().default(1.0),
    openingKills: integer("opening_kills").notNull().default(0),
    awpKills: integer("awp_kills").notNull().default(0),
    clutches: integer("clutches").notNull().default(0),
    multiKills: integer("multi_kills").notNull().default(0),
    roleMetrics: jsonb("role_metrics").$type<FantasyRoleMetrics>(),
    baseFantasyPoints: integer("base_fantasy_points").notNull().default(0),
  },
  (table) => [
    uniqueIndex("match_player_unique_idx").on(table.matchId, table.playerId),
  ]
);

export const matchMapPlayerStats = pgTable(
  "match_map_player_stats",
  {
    id: serial("id").primaryKey(),
    matchId: integer("match_id")
      .notNull()
      .references(() => matches.id, { onDelete: "cascade" }),
    mapNumber: integer("map_number").notNull(),
    mapName: text("map_name").notNull(),
    playerId: integer("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    teamId: integer("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    roundsPlayed: integer("rounds_played").notNull().default(0),
    kills: integer("kills").notNull().default(0),
    deaths: integer("deaths").notNull().default(0),
    assists: integer("assists").notNull().default(0),
    flashAssists: integer("flash_assists").notNull().default(0),
    damageAssists: integer("damage_assists").notNull().default(0),
    headshots: integer("headshots").notNull().default(0),
    kastRounds: integer("kast_rounds").notNull().default(0),
    clutchesWon: integer("clutches_won").notNull().default(0),
    tradeKills: integer("trade_kills").notNull().default(0),
    tradedDeaths: integer("traded_deaths").notNull().default(0),
    savedLostRounds: integer("saved_lost_rounds").notNull().default(0),
    knifeKills: integer("knife_kills").notNull().default(0),
    zeusKills: integer("zeus_kills").notNull().default(0),
    shotgunKills: integer("shotgun_kills").notNull().default(0),
    smgKills: integer("smg_kills").notNull().default(0),
    grenadeKills: integer("grenade_kills").notNull().default(0),
    quadRounds: integer("quad_rounds").notNull().default(0),
    bestPistolRound: boolean("best_pistol_round").notNull().default(false),
    topOfScoreboard: boolean("top_of_scoreboard").notNull().default(false),
    bottomOfScoreboard: boolean("bottom_of_scoreboard").notNull().default(false),
    aimBot: boolean("aim_bot").notNull().default(false),
  },
  (table) => [
    uniqueIndex("match_map_player_unique_idx").on(
      table.matchId,
      table.mapNumber,
      table.playerId
    ),
  ]
);

export const fantasyRosters = pgTable(
  "fantasy_rosters",
  {
    id: serial("id").primaryKey(),
    tournamentId: integer("tournament_id")
      .notNull()
      .references(() => tournaments.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    totalSpent: integer("total_spent").notNull().default(0),
    totalPoints: integer("total_points").notNull().default(0),
    lastDelta: integer("last_delta").notNull().default(0),
    captainPlayerId: integer("captain_player_id").references(() => players.id, {
      onDelete: "set null",
    }),
    boosterOne: text("booster_one"),
    boosterOnePlayerId: integer("booster_one_player_id").references(
      () => players.id,
      { onDelete: "set null" }
    ),
    boosterTwo: text("booster_two"),
    boosterTwoPlayerId: integer("booster_two_player_id").references(
      () => players.id,
      { onDelete: "set null" }
    ),
    isComplete: boolean("is_complete").notNull().default(false),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("roster_tournament_user_idx").on(
      table.tournamentId,
      table.userId
    ),
  ]
);

export const fantasyRosterPlayers = pgTable(
  "fantasy_roster_players",
  {
    id: serial("id").primaryKey(),
    rosterId: integer("roster_id")
      .notNull()
      .references(() => fantasyRosters.id, { onDelete: "cascade" }),
    playerId: integer("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    slotIndex: integer("slot_index").notNull(),
    assignedRole: text("assigned_role").notNull().default("Fragger"),
    purchasePrice: integer("purchase_price").notNull().default(0),
  },
  (table) => [
    uniqueIndex("roster_player_unique_idx").on(table.rosterId, table.playerId),
  ]
);

export const fantasyBoosterAssignments = pgTable(
  "fantasy_booster_assignments",
  {
    id: serial("id").primaryKey(),
    rosterId: integer("roster_id")
      .notNull()
      .references(() => fantasyRosters.id, { onDelete: "cascade" }),
    boosterId: text("booster_id").notNull(),
    playerId: integer("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    matchId: integer("match_id")
      .notNull()
      .references(() => matches.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("booster_roster_booster_idx").on(table.rosterId, table.boosterId),
    uniqueIndex("booster_roster_player_match_idx").on(
      table.rosterId,
      table.playerId,
      table.matchId
    ),
    index("booster_assignment_roster_idx").on(table.rosterId),
  ]
);

export const leagues = pgTable("leagues", {
  id: serial("id").primaryKey(),
  tournamentId: integer("tournament_id")
    .notNull()
    .references(() => tournaments.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
  inviteCode: text("invite_code").notNull().unique(),
  isPublic: boolean("is_public").notNull().default(true),
  ownerId: integer("owner_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const leagueMembers = pgTable(
  "league_members",
  {
    id: serial("id").primaryKey(),
    leagueId: integer("league_id")
      .notNull()
      .references(() => leagues.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    joinedAt: timestamp("joined_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("league_member_unique_idx").on(table.leagueId, table.userId),
  ]
);
