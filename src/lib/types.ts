import type { PriceBreakdown, PricingConfig } from "@/db/schema";
import type { FantasyRoleMetrics } from "./scoring";

export interface UserDTO {
  id: number;
  username: string;
  email: string;
  role: string;
  country: string;
}

export interface TournamentDTO {
  id: number;
  hltvId: number;
  slug: string;
  name: string;
  location: string;
  country: string;
  prizePool: number;
  startDate: string;
  endDate: string;
  status: string;
  draftLocked: boolean;
  currentStage: string;
  budgetCap: number;
  maxPerTeam: number;
  pricingConfig: PricingConfig;
}

export interface TeamDTO {
  id: number;
  tournamentId: number;
  code: string;
  name: string;
  country: string;
  groupName: string;
  seedType: string;
  hltvRank: number | null;
  vrsRank: number | null;
  coach: string | null;
  primaryColor: string;
  secondaryColor: string;
  wins: number;
  losses: number;
  roundDiff: number;
  points: number;
}

export interface PlayerDTO {
  id: number;
  tournamentId: number;
  teamId: number;
  nickname: string;
  fullName: string | null;
  photoUrl: string | null;
  country: string;
  primaryRole: string;
  rating: number;
  adr: number;
  kast: number;
  kpr: number;
  dpr: number;
  impact: number;
  price: number;
  basePrice: number;
  priceOverride: number | null;
  priceBreakdown: PriceBreakdown | null;
  expectedPoints: number;
  fantasyPointsTotal: number;
  isTba: boolean;
  active: boolean;
  teamCode: string;
  teamName: string;
  teamCountry: string;
  teamColor: string;
  teamSecondaryColor: string;
  groupName: string;
  hltvRank: number | null;
  vrsRank: number | null;
  pickCount: number;
  pickPct: number;
}

export interface MatchTeamBrief {
  id: number;
  code: string;
  name: string;
  country: string;
  primaryColor: string;
  secondaryColor: string;
  hltvRank: number | null;
}

export interface MatchDTO {
  id: number;
  tournamentId: number;
  hltvMatchId: number | null;
  stage: string;
  bestOf: number;
  mapName: string | null;
  teamAId: number | null;
  teamBId: number | null;
  teamALabel: string | null;
  teamBLabel: string | null;
  scoreA: number;
  scoreB: number;
  roundsA: number;
  roundsB: number;
  winnerTeamId: number | null;
  status: string;
  scheduledAt: string;
  teamA: MatchTeamBrief | null;
  teamB: MatchTeamBrief | null;
}

export interface LeaderboardSlotDTO {
  rosterId: number;
  playerId: number;
  assignedRole: string;
  slotIndex: number;
  nickname: string;
  country: string;
  teamCode: string;
  teamColor: string;
  fantasyPointsTotal: number;
}

export interface LeaderboardEntryDTO {
  rank: number;
  rosterId: number;
  rosterName: string;
  userId: number;
  username: string;
  country: string;
  totalSpent: number;
  totalPoints: number;
  lastDelta: number;
  captainPlayerId: number | null;
  isComplete: boolean;
  updatedAt: string | Date;
  players: LeaderboardSlotDTO[];
}

export interface TournamentPayloadDTO {
  tournament: TournamentDTO;
  draftClosesAt: number | null;
  draftTestClosesAt: number | null;
  draftClosed: boolean;
  participantCount: number;
  teams: TeamDTO[];
  players: PlayerDTO[];
  matches: MatchDTO[];
  leaderboard: LeaderboardEntryDTO[];
}

export interface RosterMatchLogDTO {
  matchId: number;
  stage: string;
  mapName: string | null;
  opponentCode: string;
  won: boolean;
  scoreText: string;
  kills: number;
  deaths: number;
  assists: number;
  adr: number;
  rating: number;
  basePts: number;
  rolePts: number;
  roleTier: "major" | "minor" | "penalty" | "none";
  roleReason: string;
  boosterId: string | null;
  boosterLabel: string | null;
  boosterTriggered: boolean | null;
  boosterTriggerMaps: string[];
  boosterPts: number;
  captainBonus: number;
  finalPts: number;
}

export type BoosterAssignmentStatus =
  | "pending"
  | "in_progress"
  | "triggered"
  | "failed";

export interface BoosterAssignmentInput {
  boosterId: string;
  playerId: number;
  matchId: number;
}

export interface BoosterAssignmentDTO {
  id: number;
  boosterId: string;
  playerId: number;
  matchId: number;
  playerNickname: string;
  matchStage: string;
  matchStatus: string;
  opponentCode: string;
  scheduledAt: string;
  status: BoosterAssignmentStatus;
  points: number;
  triggerMaps: string[];
  locked: boolean;
}

export interface RosterSlotDetailDTO {
  slotIndex: number;
  assignedRole: string;
  purchasePrice: number;
  playerId: number;
  nickname: string;
  country: string;
  primaryRole: string;
  rating: number;
  price: number;
  teamId: number;
  teamCode: string;
  teamName: string;
  teamColor: string;
  isCaptain: boolean;
  pointsEarned: number;
  matchLogs: RosterMatchLogDTO[];
}

export interface RosterDetailDTO {
  id: number;
  tournamentId: number;
  userId: number;
  username: string;
  country: string;
  name: string;
  totalSpent: number;
  totalPoints: number;
  lastDelta: number;
  captainPlayerId: number | null;
  boosterAssignments: BoosterAssignmentDTO[];
  isComplete: boolean;
  updatedAt: string | Date;
  slots: RosterSlotDetailDTO[];
}

export type MatchStatsSource = "cito" | "database" | "unavailable" | "not_started";

export interface MatchStatLineDTO {
  id: number;
  playerId: number;
  teamId: number;
  nickname: string;
  teamCode: string;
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
  roleMetrics: FantasyRoleMetrics | null;
  baseFantasyPoints: number;
}

export interface MatchMapStatLineDTO {
  id: number;
  matchId: number;
  mapNumber: number;
  mapName: string;
  playerId: number;
  teamId: number;
  nickname: string;
  teamCode: string;
  roundsPlayed: number;
  kills: number;
  deaths: number;
  assists: number;
  flashAssists: number;
  damageAssists: number;
  headshots: number;
  kastRounds: number;
  clutchesWon: number;
  tradeKills: number;
  tradedDeaths: number;
  savedLostRounds: number;
  knifeKills: number;
  zeusKills: number;
  shotgunKills: number;
  smgKills: number;
  grenadeKills: number;
  quadRounds: number;
  bestPistolRound: boolean;
  topOfScoreboard: boolean;
  bottomOfScoreboard: boolean;
  aimBot: boolean;
}

export interface BoosterRateDTO {
  triggered: number;
  sample: number;
  pct: number | null;
  supported: boolean;
}

export interface RoleScoreDTO {
  points: number;
  tier: "major" | "minor" | "penalty" | "none";
  reason: string;
}

export interface RoleRateDTO {
  sample: number;
  major: number;
  minor: number;
  penalty: number;
  none: number;
  successPct: number | null;
}

export interface MatchPowerPlayerDTO {
  knifeKills?: number | null;
  demo?: boolean;
  clutchWins?:number[];
  playerId: number;
  nickname: string;
  teamId: number;
  teamCode: string;
  boosterRates: Record<string, BoosterRateDTO>;
  roleRates: Record<string, RoleRateDTO>;
}

export interface MatchStatsPayloadDTO {
  matchId: number;
  source: MatchStatsSource;
  fetchedAt: string | null;
  stats: MatchStatLineDTO[];
  maps: MatchMapStatLineDTO[];
  power: MatchPowerPlayerDTO[];
}
