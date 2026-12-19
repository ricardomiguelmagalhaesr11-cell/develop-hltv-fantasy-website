import { db } from '@/db';
import { players,teams } from '@/db/schema';
import { eq,inArray } from 'drizzle-orm';
import { buildPowerPlayers } from '@/lib/match-stats';
import { playerHistory } from '@/lib/player-history';

export async function GET(req:Request){
  const ids=[...new Set((new URL(req.url).searchParams.get('ids')??'').split(',').map(Number))];
  if(ids.length>5 || ids.some(id=>!Number.isInteger(id)||id<1||id>2147483647)) return Response.json({error:'Plantel inválido'},{status:400});
  const roster=await db.select({playerId:players.id,nickname:players.nickname,teamId:players.teamId,teamCode:teams.code}).from(players).innerJoin(teams,eq(players.teamId,teams.id)).where(inArray(players.id,ids));
  const history=await playerHistory(roster);
  return Response.json(buildPowerPlayers(roster,history),{headers:{'Cache-Control':'private, max-age=60'}});
}
