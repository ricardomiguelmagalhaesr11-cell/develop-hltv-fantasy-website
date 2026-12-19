import snapshot from './cito-snapshot.json';
import type { PlayerMatchHistory, PowerPlayerIdentity } from './match-stats';
import {parseMatchStart} from './booster-triggers';

// Negative internal IDs keep reference games out of tournament results and links.
// Cito API CS2 Dataset (CC BY 4.0), filtered by scripts/power-snapshot.py.
type ReferenceGame = {
  pid:string; id:number; time:string; stage:string; opponent:string;
  bo:number; sa:number; sb:number;
  maps:Array<{
    n:number; map:string; ra:number; rb:number; k:number; d:number; a:number;
    hs:number|null; adr:number|null; kast:number|null; rating:number; fk:number; fd:number;
    aimKnown:boolean; top:boolean; bottom:boolean; aim:boolean;
  }>;
};
const archive: Record<string, ReferenceGame[]> = snapshot;
export function withReference(p:PowerPlayerIdentity, local:PlayerMatchHistory[]){
  const history=local.filter(g=>g.stat.roleMetrics?.source!=='demo');
  const {nickname,teamId,teamCode,playerId}=p;
  const key=nickname.toLowerCase();
  const games=Object.hasOwn(archive,key)?archive[key]:[];
  for(const g of games){
    if(history.some(h=>h.match.hltvMatchId===g.id))continue;
    const id=-g.id;
    const sum=(f:(m:typeof g.maps[number])=>number)=>g.maps.reduce((n,m)=>n+f(m),0);
    const roundsPlayed=sum(m=>m.ra+m.rb);
    if(!roundsPlayed)continue;
    const avg=(field:'adr'|'kast'|'rating')=>sum(m=>(m[field]??0)*(m.ra+m.rb))/roundsPlayed;
    const unavailable=['flashAssists','awpKills','clutchesWon','multiKills'];
    if(g.maps.some(m=>m.adr==null))unavailable.push('adr');
    if(g.maps.some(m=>m.kast==null))unavailable.push('kast');
    if(g.maps.some(m=>m.hs==null))unavailable.push('headshots');
    if(g.maps.some(m=>!m.aimKnown))unavailable.push('aimBot');
    history.push({
      match:{id,tournamentId:0,hltvMatchId:g.id,stage:g.stage,bestOf:g.bo,mapName:g.bo===1?g.maps[0].map:null,
        scheduledAt:g.time,status:'finished',teamAId:teamId,teamBId:-1,teamALabel:null,teamBLabel:g.opponent,teamA:null,teamB:null,
        scoreA:g.sa,scoreB:g.sb,roundsA:sum(m=>m.ra),roundsB:sum(m=>m.rb),winnerTeamId:g.sa>g.sb?teamId:-1},
      stat:{...p,id,kills:sum(m=>m.k),deaths:sum(m=>m.d),assists:sum(m=>m.a),rating:avg('rating'),adr:avg('adr'),kast:100*avg('kast'),
        openingKills:sum(m=>m.fk),awpKills:0,flashAssists:0,clutches:0,multiKills:0,baseFantasyPoints:0,
        roleMetrics:{roundsPlayed,source:'cito',unavailable,firstDeaths:sum(m=>m.fd),headshots:unavailable.includes('headshots')?undefined:sum(m=>m.hs??0)}},
      maps:g.maps.map(m=>({nickname,teamId,teamCode,playerId,id:m.n,matchId:id,mapName:m.map,mapNumber:m.n,roundsPlayed:m.ra+m.rb,
        kills:m.k,deaths:m.d,assists:m.a,headshots:m.hs??0,kastRounds:Math.round((m.kast??0)*(m.ra+m.rb)),
        topOfScoreboard:m.top,bottomOfScoreboard:m.bottom,aimBot:m.aim,flashAssists:0,damageAssists:0,clutchesWon:0,tradeKills:0,tradedDeaths:0,
        savedLostRounds:0,knifeKills:0,zeusKills:0,shotgunKills:0,smgKills:0,grenadeKills:0,quadRounds:0,bestPistolRound:false}))
    });
  }
  return history.sort((a,b)=>(parseMatchStart(b.match.scheduledAt)||0)-(parseMatchStart(a.match.scheduledAt)||0)||b.match.id-a.match.id).slice(0,5);
}
