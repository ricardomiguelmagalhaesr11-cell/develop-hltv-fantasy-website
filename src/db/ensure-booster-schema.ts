import { sql } from "drizzle-orm";
import { db } from "./index";

let ensured: Promise<void> | null = null;

async function createSchema() {
  await db.execute(sql`ALTER TABLE "match_player_stats" ADD COLUMN IF NOT EXISTS "role_metrics" jsonb`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "match_map_player_stats" (
      "id" serial PRIMARY KEY NOT NULL,
      "match_id" integer NOT NULL REFERENCES "matches"("id") ON DELETE CASCADE,
      "map_number" integer NOT NULL,
      "map_name" text NOT NULL,
      "player_id" integer NOT NULL REFERENCES "players"("id") ON DELETE CASCADE,
      "team_id" integer NOT NULL REFERENCES "teams"("id") ON DELETE CASCADE,
      "rounds_played" integer DEFAULT 0 NOT NULL,
      "kills" integer DEFAULT 0 NOT NULL,
      "deaths" integer DEFAULT 0 NOT NULL,
      "assists" integer DEFAULT 0 NOT NULL,
      "flash_assists" integer DEFAULT 0 NOT NULL,
      "damage_assists" integer DEFAULT 0 NOT NULL,
      "headshots" integer DEFAULT 0 NOT NULL,
      "kast_rounds" integer DEFAULT 0 NOT NULL,
      "clutches_won" integer DEFAULT 0 NOT NULL,
      "trade_kills" integer DEFAULT 0 NOT NULL,
      "traded_deaths" integer DEFAULT 0 NOT NULL,
      "saved_lost_rounds" integer DEFAULT 0 NOT NULL,
      "knife_kills" integer DEFAULT 0 NOT NULL,
      "zeus_kills" integer DEFAULT 0 NOT NULL,
      "shotgun_kills" integer DEFAULT 0 NOT NULL,
      "smg_kills" integer DEFAULT 0 NOT NULL,
      "grenade_kills" integer DEFAULT 0 NOT NULL,
      "quad_rounds" integer DEFAULT 0 NOT NULL,
      "best_pistol_round" boolean DEFAULT false NOT NULL,
      "top_of_scoreboard" boolean DEFAULT false NOT NULL,
      "bottom_of_scoreboard" boolean DEFAULT false NOT NULL,
      "aim_bot" boolean DEFAULT false NOT NULL
    )
  `);
  await db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS "match_map_player_unique_idx"
    ON "match_map_player_stats" ("match_id", "map_number", "player_id")
  `);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "fantasy_booster_assignments" (
      "id" serial PRIMARY KEY NOT NULL,
      "roster_id" integer NOT NULL REFERENCES "fantasy_rosters"("id") ON DELETE CASCADE,
      "booster_id" text NOT NULL,
      "player_id" integer NOT NULL REFERENCES "players"("id") ON DELETE CASCADE,
      "match_id" integer NOT NULL REFERENCES "matches"("id") ON DELETE CASCADE,
      "created_at" timestamp DEFAULT now() NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL
    )
  `);
  await db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS "booster_roster_booster_idx"
    ON "fantasy_booster_assignments" ("roster_id", "booster_id")
  `);
  await db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS "booster_roster_player_match_idx"
    ON "fantasy_booster_assignments" ("roster_id", "player_id", "match_id")
  `);
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS "booster_assignment_roster_idx"
    ON "fantasy_booster_assignments" ("roster_id")
  `);
  await db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS "matches_tournament_hltv_unique"
    ON "matches" ("tournament_id", "hltv_match_id")
    WHERE "hltv_match_id" IS NOT NULL
  `);
}

export function ensureFantasyBoosterSchema(): Promise<void> {
  if (!ensured) {
    ensured = createSchema().catch((err) => {
      ensured = null;
      throw err;
    });
  }
  return ensured;
}
