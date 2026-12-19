import {withReference} from "./power-reference";
import { and, eq, inArray, asc, sql } from 'drizzle-orm';
import { db } from '@/db';
import { matches, matchMapPlayerStats as maps, matchPlayerStats as stats } from '@/db/schema';
import { parseMatchStart } from './booster-triggers';
import type { PlayerMatchHistory, PowerPlayerIdentity } from './match-stats';

// Select only lightweight references before fetching the map and metric payloads.
export async function playerHistory(roster: PowerPlayerIdentity[]) {
  const result = new Map<number, PlayerMatchHistory[]>();
  if (!roster.length) return result;
  const ids = roster.map(p=>p.playerId);
  const refs = await db.select({id:stats.id,playerId:stats.playerId,matchId:matches.id,time:matches.scheduledAt})
    .from(stats).innerJoin(matches,eq(matches.id,stats.matchId))
    .where(and(eq(matches.status,'finished'),sql`${stats.roleMetrics}->>'source' is distinct from 'demo'`,inArray(stats.playerId,ids)));
  const counts = new Map<number,number>();
  const recent = refs.map(r=>({...r,start:parseMatchStart(r.time)||0}))
    .sort((a,b)=>b.start-a.start || b.matchId-a.matchId)
    .filter(r=>{
      const n=counts.get(r.playerId)??0;
      counts.set(r.playerId,n+1);
      return n<5;
    });
  function complete(){
    for(const p of roster) result.set(p.playerId,withReference(p,result.get(p.playerId)??[]));
    return result;
  }
  if (!recent.length) return complete();
  const selected=inArray(stats.id,recent.map(r=>r.id));
  const [games,lines]=await Promise.all([
    db.select({stat:stats,match:matches}).from(stats).innerJoin(matches,eq(matches.id,stats.matchId)).where(selected),
    db.select({id:stats.id,map:maps}).from(maps).innerJoin(stats,and(eq(maps.playerId,stats.playerId),eq(maps.matchId,stats.matchId))).where(selected).orderBy(asc(maps.mapNumber))
  ]);
  const byId=new Map(games.map(g=>[g.stat.id,g]));
  const mapGroups=new Map<number,(typeof maps.$inferSelect)[]>();
  for(const {id,map} of lines) mapGroups.set(id,[...(mapGroups.get(id)??[]),map]);
  const identities=new Map(roster.map(p=>[p.playerId,p]));
  for(const ref of recent){
    const game=byId.get(ref.id);
    if(!game) continue;
    const {nickname,teamCode}=identities.get(ref.playerId)!;
    const list=result.get(ref.playerId)??[];
    list.push({match:{...game.match,teamA:null,teamB:null},stat:{...game.stat,nickname,teamCode},maps:(mapGroups.get(ref.id)??[]).map(m=>({...m,nickname,teamCode}))});
    result.set(ref.playerId,list);
  }
  return complete();
}
