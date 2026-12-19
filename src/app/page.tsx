import {after} from "next/server";
import {syncFinished} from "@/lib/match-stats-service";
import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { matchMapPlayerStats, matchPlayerStats } from "@/db/schema";
import { getFullTournamentPayload } from "@/lib/tournament-service";
import { getCurrentUser } from "@/lib/auth";
import { PowerView } from "@/components/PowerView";
import { parseMatchStart } from "@/lib/booster-triggers";
import Event from "./events/9481/roman-imperium-cup-x/page";

export const dynamic = "force-dynamic";
export default async function Home(props: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  if ((await props.searchParams).tab) return Event(props);
  const [data, user] = await Promise.all([
    getFullTournamentPayload(),
    getCurrentUser(),
  ]);
  if (!data) return Event(props);
  const games = data.matches
    .filter((m) => m.status === "finished")
    .sort(
      (a, b) =>
        parseMatchStart(b.scheduledAt) - parseMatchStart(a.scheduledAt) ||
        b.id - a.id,
    );
  if(process.env.CITO_API_KEY) after(async()=>{await syncFinished(games.filter(g=>g.hltvMatchId).map(g=>g.id))});
  const ids = games.map((m) => m.id);
  const [stats, maps] = ids.length
    ? await Promise.all([
        db
          .select()
          .from(matchPlayerStats)
          .where(inArray(matchPlayerStats.matchId, ids)),
        db
          .select()
          .from(matchMapPlayerStats)
          .where(inArray(matchMapPlayerStats.matchId, ids))
          .orderBy(matchMapPlayerStats.mapNumber),
      ])
    : [[], []];
  const players = data.players
    .filter((p) => !p.isTba)
    .map((player) => {
      const identity = { nickname: player.nickname, teamCode: player.teamCode };
      const history = games.flatMap((match) => {
        const row = stats.find(
          (s) => s.matchId === match.id && s.playerId === player.id,
        );
        if (!row) return [];
        return [
          {
            match,
            stat: { ...row, ...identity },
            maps: maps
              .filter((m) => m.matchId === match.id && m.playerId === player.id)
              .map((m) => ({ ...m, ...identity })),
          },
        ];
      });
      return { ...player, history };
    });
  return (
    <PowerView
      players={players}
      initialUser={user}
      title={data.tournament.name}
    />
  );
}
