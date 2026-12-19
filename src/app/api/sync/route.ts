import { getFullTournamentPayload } from "@/lib/tournament-service";
import { syncFinished } from "@/lib/match-stats-service";
export async function GET(req: Request) {
  const key = process.env.CRON_SECRET;
  if (!key || req.headers.get("authorization") !== `Bearer ${key}`)
    return Response.json({ error: "Sem acesso" }, { status: 401 });
  if (!process.env.CITO_API_KEY)
    return Response.json({ error: "CITO_API_KEY em falta" }, { status: 503 });
  const tournament = await getFullTournamentPayload();
  if (!tournament)
    return Response.json({ error: "Torneio não encontrado" }, { status: 404 });
  const ids = tournament.matches
    .filter((m) => m.status === "finished" && m.hltvMatchId)
    .map((m) => m.id);
  return Response.json({
    finished: ids.length,
    updated: await syncFinished(ids),
  });
}
